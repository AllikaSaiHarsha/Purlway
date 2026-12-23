import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightIcon, HashIcon, LockIcon, PlusIcon, SearchIcon, SignInIcon, SignOutIcon, StarFillIcon, StarIcon, SyncIcon
} from '@primer/octicons-react';
import { createRoom, joinRoom } from '../lib/auth.js';
import Field from './Field.jsx';

function RoomForm({ token, intent, onJoined }) {
  const [mode, setMode] = useState(intent?.mode || 'create');
  const [name, setName] = useState(intent?.name || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const form = useRef(null);
  const creating = mode === 'create';
  const cleanName = name.trim().replace(/^#/, '').toLowerCase().replace(/[\s-]+/g, '-');

  useEffect(() => {
    if (!intent) return;
    setMode(intent.mode);
    setName(intent.name);
    setError('');
    form.current.reset();
    const frame = requestAnimationFrame(() => {
      form.current?.elements.namedItem(intent.name ? 'password' : 'room')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [intent]);

  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    const password = String(new FormData(event.currentTarget).get('password') || '');
    if (!/^[a-z0-9_-]{1,30}$/.test(cleanName) || (creating && cleanName.length < 2)) {
      setError('Use ' + (creating ? '2–30' : '1–30') + ' letters, numbers, dashes or underscores.');
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError('Room password exceeds 72 bytes. Try fewer characters.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await (creating ? createRoom : joinRoom)(cleanName, password, token);
      if (form.current) onJoined(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={form} className="room-form" onSubmit={submit} aria-busy={busy} aria-labelledby="room-form-title">
      <div className="room-tabs" role="group" aria-label="Room action">
        {['create', 'join'].map(value => (
          <button type="button" key={value} aria-pressed={mode === value} disabled={busy}
            onClick={() => { setMode(value); setError(''); }}>
            {value === 'create' ? <><PlusIcon /> Create</> : <><SignInIcon /> Join</>}
          </button>
        ))}
      </div>
      <header>
        <h2 id="room-form-title">{creating ? 'Create a room' : 'Join a room'}</h2>
        <p>{creating ? 'Share the name and password with your team.' : 'Enter the details shared by your team.'}</p>
      </header>
      <Field label={creating ? 'New room name' : 'Room name to join'}
        icon={HashIcon} placeholder="design-studio" name="room" required autoComplete="off"
        maxLength={name.startsWith('#') ? 31 : 30} readOnly={busy} value={name} onChange={event => setName(event.target.value)}
        hint={cleanName && name !== cleanName && /^[a-z0-9_-]+$/.test(cleanName) ? 'Opens as #' + cleanName : ''} />
      <Field key={mode} label={creating ? 'New room password' : 'Room password to join'}
        secret icon={LockIcon} placeholder={creating ? 'At least 4 characters' : 'For locked rooms'}
        name="password" required={creating} minLength={creating ? 4 : undefined} readOnly={busy}
        autoComplete={creating ? 'new-password' : 'off'} />
      {error && <p role="alert" className="alert">{error}</p>}
      <button type="submit" className="btn primary form-action" disabled={busy}>
        {busy ? (creating ? 'Creating…' : 'Joining…') : (creating ? 'Create room' : 'Join room')}
        {busy ? <span className="spinner" /> : <ArrowRightIcon />}
      </button>
    </form>
  );
}

export default function RoomHub({
  username, rooms, onSelectRoom, onAskLeave, notice, loading, error, onRetry, intent, token, onJoined,
  drafts, onTogglePin
}) {
  const [filter, setFilter] = useState('');
  const query = filter.trim().replace(/^#/, '').toLowerCase();
  const results = rooms.filter(item => item.name.includes(query));
  const heading = useRef(null);
  useEffect(() => {
    if (!intent) heading.current?.focus({ preventScroll: true });
  }, [intent]);

  return (
    <main className="hub-scroll">
      <div className="hub">
        <header className="hub-intro">
          <h1 ref={heading} tabIndex={-1}>Hi, {username}</h1>
          <p>Pick a room to start chatting.</p>
        </header>
        {notice && <p className="hub-notice" role="status">{notice}</p>}
        <div className="hub-columns">
          <section className="directory" aria-labelledby="rooms-title">
            <header>
              <h2 id="rooms-title">Your rooms <span>{rooms.length}</span></h2>
              <button type="button" className="icon-btn" aria-label="Refresh rooms" title="Refresh rooms"
                onClick={onRetry} disabled={loading}><SyncIcon /></button>
            </header>
            {(rooms.length > 3 || filter) && (
              <div className="field-control">
                <SearchIcon />
                <input aria-label="Filter rooms" placeholder="Filter rooms" type="search"
                  value={filter} onChange={event => setFilter(event.target.value)} />
              </div>
            )}
            {error && <p className="alert" role="alert">{error} <button className="link-btn" onClick={onRetry}>Try again</button></p>}
            {loading && !rooms.length && <p role="status">Loading rooms…</p>}
            {!results.length && query && <p role="status">No rooms match your search.</p>}
            {results.map(({ name, admin, locked, pinned }) => (
              <div className="directory-row" key={name}>
                <button type="button" className="room-link" onClick={() => onSelectRoom(name)}>
                  <span className="room-symbol">{locked ? <LockIcon size={19} /> : <HashIcon size={19} />}</span>
                  <span className="room-name">
                    <strong>{name}{drafts.has(name) && <span className="draft-label">Draft</span>}</strong>
                    <small>{name === 'general' ? 'Everyone on Purlway' : (admin ? 'You manage this room' : 'Member')}</small>
                  </span>
                  <ArrowRightIcon />
                </button>
                <button type="button" className="icon-btn pin-action" aria-label={'Pin #' + name}
                  title={(pinned ? 'Unpin #' : 'Pin #') + name} aria-pressed={pinned} onClick={() => onTogglePin(name)}>
                  {pinned ? <StarFillIcon /> : <StarIcon />}
                </button>
                {!admin && name !== 'general' && (
                  <button type="button" className="icon-btn" title={'Leave #' + name} aria-label={'Leave #' + name}
                    onClick={() => onAskLeave(name)}><SignOutIcon /></button>
                )}
              </div>
            ))}
          </section>
          <RoomForm intent={intent} token={token} onJoined={onJoined} />
        </div>
      </div>
    </main>
  );
}
