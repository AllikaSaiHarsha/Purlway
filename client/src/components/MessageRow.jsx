import { Component, lazy, memo, Suspense, useEffect, useRef, useState } from 'react';
import { CheckIcon, CopyIcon, ReplyIcon, SmileyIcon } from '@primer/octicons-react';
import Avatar from './Avatar.jsx';
import { copyText } from '../lib/clipboard.js';

const MarkdownBody = lazy(() => import('./MarkdownBody.jsx'));
const REACTIONS = ['👍', '👎', '😄', '🎉', '😕', '❤️', '🚀', '👀'];
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

// If the markdown bundle is unavailable, keep the conversation readable.
class MessageContent extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const fallback = <div className="md-plain">{this.props.text}</div>;
    if (this.state.failed) return fallback;
    return (
      <Suspense fallback={fallback}>
        <MarkdownBody text={this.props.text} />
      </Suspense>
    );
  }
}

function RowActions({ message, me, onReact, onReply }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const actions = useRef(null);
  const trigger = useRef(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const closeOutside = event => {
      if (!actions.current?.contains(event.target)) setOpen(false);
    };
    const picker = actions.current.querySelector('.react-picker');
    picker.querySelector('button')?.focus({ preventScroll: true });
    picker.scrollIntoView({ block: 'nearest' });
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };

  const copy = async () => {
    const success = await copyText(message.text);
    clearTimeout(timer.current);
    setStatus(success ? 'Copied' : 'Copy failed');
    timer.current = setTimeout(() => setStatus(''), 2000);
  };

  return (
    <div className="row-actions" ref={actions} onKeyDown={e => {
      if (e.key === 'Escape' && open) {
        e.stopPropagation();
        close();
      }
    }}>
      {status && <span className="copy-status" role="status">{status}</span>}
      <button type="button" className="icon-btn" aria-label="Copy message" title="Copy message"
        onClick={() => { setOpen(false); copy(); }}>
        {status === 'Copied' ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
      </button>
      <button type="button" className="icon-btn" aria-label="Quote reply" title="Quote reply"
        onClick={() => { setOpen(false); onReply(message); }}>
        <ReplyIcon size={16} />
      </button>
      <button type="button" className="icon-btn" ref={trigger}
        aria-label="Add reaction" title="Add reaction" aria-expanded={open} onClick={() => setOpen(!open)}>
        <SmileyIcon size={16} />
      </button>
      {open && (
        <div className="react-picker" role="group" aria-label="Choose a reaction">
          {REACTIONS.map(emoji => (
            <button type="button" key={emoji} aria-label={'React ' + emoji}
              aria-pressed={!!message.reactions?.some(r => r.emoji === emoji && r.users.includes(me))}
              onClick={() => { close(); onReact(message.id, emoji); }}>
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function MessageRow({ message, me, onReact, onReply, highlighted }) {
  const own = message.username === me;
  const date = new Date(message.createdAt);
  return (
    <article id={'msg-' + message.id} className={'message-row' + (highlighted ? ' hit' : '')}>
      <Avatar name={message.username} own={own} size={34} />
      <div className="message-content">
        <header className="message-head">
          <strong>{message.username}</strong>
          {own && <span className="self-label">You</span>}
          <time dateTime={message.createdAt} title={date.toLocaleString()}>{timeFormat.format(date)}</time>
          <RowActions message={message} me={me} onReact={onReact} onReply={onReply} />
        </header>
        <MessageContent text={message.text} />
        {message.reactions?.length > 0 && (
          <div className="reactions">
            {message.reactions.map(({ emoji, users }) => (
              <button type="button" key={emoji} className="reaction-pill"
                aria-pressed={users.includes(me)} aria-label={emoji + ' by ' + users.join(', ')}
                title={users.join(', ')} onClick={() => onReact(message.id, emoji)}>
                <span>{emoji}</span> {users.length}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export default memo(MessageRow);
