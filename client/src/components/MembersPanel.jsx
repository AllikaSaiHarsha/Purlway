import { useEffect, useRef, useState } from 'react';
import { PersonAddIcon, SearchIcon } from '@primer/octicons-react';
import Avatar from './Avatar.jsx';
import Dialog, { ConfirmDialog, PanelHeader } from './Dialog.jsx';
import { getToken, fetchMembers, addMember, removeMember } from '../lib/auth.js';

export default function MembersPanel({ me, room, onlineUsers, onClose }) {
  const [roster, setRoster] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState('');
  const [pending, setPending] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState('');
  const addRef = useRef(null);
  const listHeading = useRef(null);

  const general = room === 'general';
  useEffect(() => {
    if (general) return;
    let current = true;
    setRoster(null);
    setError('');
    fetchMembers(room, getToken())
      .then(data => {
        if (current) setRoster(data);
      })
      .catch(err => {
        if (current) setError(err.message || 'Could not load members.');
      });
    return () => { current = false; };
  }, [room, general, attempt]);

  const submitAdd = async (event) => {
    event.preventDefault();
    const username = name.trim();
    if (!username || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setRoster(await addMember(room, username, getToken()));
      setName('');
      setFilter('');
      setNotice(username + ' added to the room.');
    } catch (err) {
      setError(err.message || 'Could not add this member. Please try again.');
    } finally {
      setBusy(false);
      addRef.current?.focus();
    }
  };

  const confirmRemoval = async () => {
    // The confirmation dialog owns errors and stays open for a retry.
    setRoster(await removeMember(room, pending, getToken()));
    setNotice(pending + ' removed from the room.');
    setPending('');
    // The remove button that opened the confirmation no longer exists.
    requestAnimationFrame(() => listHeading.current?.focus());
  };

  const admin = roster?.createdBy === me;
  const members = general ? onlineUsers.map(username => ({ username, admin: false })) : roster?.members || [];
  const ready = general || !!roster;
  const title = general ? 'Online now' : 'Members';
  const online = new Set(onlineUsers);
  const query = filter.trim().toLowerCase();
  const visible = members.filter(member => member.username.toLowerCase().includes(query));

  return (
    <>
      <Dialog label={title + ' in #' + room} className="pw-members" onClose={onClose}>
        <PanelHeader title={title} room={room} onClose={onClose} />
        <div className="pw-body">
          {!ready && !error && <p role="status" className="pw-notice"><span className="spinner" aria-hidden="true" /> Loading members…</p>}
          {admin && (
            <form className="pw-add" onSubmit={submitAdd}>
              <label htmlFor="pw-member-name">Add a member</label>
              <div className="pw-add-row">
                <input
                  id="pw-member-name"
                  ref={addRef}
                  value={name}
                  onChange={event => setName(event.target.value)}
                  placeholder="Enter a username"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  readOnly={busy}
                  maxLength={20}
                  required
                />
                <button type="submit" className="btn primary" disabled={busy || !name.trim()}>
                  {busy ? <span className="spinner" aria-hidden="true" /> : <PersonAddIcon size={16} />}
                  {busy ? 'Adding…' : 'Add'}
                </button>
              </div>
            </form>
          )}
          {error && (
            <div className="alert" role="alert">
              {error}
              {!roster && <button type="button" className="pw-retry" onClick={() => setAttempt(n => n + 1)}>Try again</button>}
            </div>
          )}
          {ready && (
            <>
              <p role="status" className="pw-success">{notice}</p>
              <h3 className="pw-label" ref={listHeading} tabIndex={-1}>
                {!general && <>{members.length} {members.length === 1 ? 'member' : 'members'} · </>}
                {members.filter(m => online.has(m.username)).length} online
              </h3>
              {(members.length > 8 || filter) && (
                <div className="pw-filter">
                  <SearchIcon size={16} />
                  <input
                    type="search"
                    value={filter}
                    onChange={event => setFilter(event.target.value)}
                    aria-label="Filter members"
                    placeholder="Filter members"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
              )}
              <ul className="pw-roster">
                {visible.map(({ username, admin: owner }) => (
                  <li key={username}>
                    <span className="pw-member-avatar">
                      <Avatar name={username} size={34} />
                      {online.has(username) && <span className="pw-online"><span className="sr-only">Online</span></span>}
                    </span>
                    <span className="pw-member-name">
                      {username}
                      {username === me && <span> (you)</span>}
                    </span>
                    {owner && <span className="pw-owner">Admin</span>}
                    {admin && !owner && username !== me && (
                      <button
                        type="button"
                        className="pw-remove"
                        aria-label={`Remove ${username}`}
                        disabled={busy}
                        onClick={() => {
                          setNotice('');
                          setError('');
                          setPending(username);
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {!visible.length && <p className="pw-notice" role="status">{query ? 'No members match that name.' : (general ? 'No one is online.' : 'No members yet.')}</p>}
            </>
          )}
        </div>
      </Dialog>
      {pending && (
        <ConfirmDialog
          title={`Remove ${pending}?`}
          action="Remove member"
          pending="Removing…"
          onCancel={() => setPending('')}
          onConfirm={confirmRemoval}
        >
          They’ll lose access to #{room} immediately. Their messages will stay in the room.
        </ConfirmDialog>
      )}
    </>
  );
}
