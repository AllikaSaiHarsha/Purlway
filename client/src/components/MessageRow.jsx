import { Component, lazy, memo, Suspense, useEffect, useState } from 'react';
import { CheckIcon, CopyIcon, KebabHorizontalIcon, ReplyIcon, SmileyIcon, XIcon } from '@primer/octicons-react';
import Avatar from './Avatar.jsx';
import Dialog from './Dialog.jsx';
import { EmojiPicker } from './Composer.jsx';
import { copyText } from '../lib/clipboard.js';
import '../messages.css';

const MarkdownBody = lazy(() => import('./MarkdownBody.jsx'));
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

function MessageRow({ message, me, onReact, onReply, highlighted, grouped, fresh }) {
  const own = message.username === me;
  const date = new Date(message.createdAt);
  const time = timeFormat.format(date);
  const author = message.username + ' at ' + time;
  const [panel, setPanel] = useState('');
  const [status, setStatus] = useState('');
  const [arriving] = useState(fresh);
  const close = () => setPanel('');
  const react = () => setPanel('reactions');

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(''), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  const copy = async () => {
    close();
    setStatus('');
    const copied = await copyText(message.text);
    setStatus(copied ? 'Copied' : 'Copy failed');
  };

  const actions = [
    { label: 'Quote reply', Icon: ReplyIcon, run: () => { close(); onReply(message); } },
    { label: 'Add reaction', Icon: SmileyIcon, run: react, dialog: true },
    { label: 'Copy message', Icon: status === 'Copied' ? CheckIcon : CopyIcon, run: copy }
  ];
  const buttons = labelled => actions.map(({ label, Icon, run, dialog }) => (
    <button type="button" key={label} className={labelled ? 'message-option' : 'icon-btn'}
      aria-label={label} title={label} aria-haspopup={dialog ? 'dialog' : undefined} onClick={run}>
      <Icon size={16} />{labelled && label}
    </button>
  ));

  const classes = [
    'message-row', grouped && 'grouped', highlighted && 'hit', arriving && 'fresh'
  ].filter(Boolean).join(' ');

  return (
    <article id={'msg-' + message.id} className={classes} aria-label={author} tabIndex={-1}>
      <Avatar name={message.username} size={38} />
      <div className="message-content">
        <header className="message-head">
          <strong>{message.username}</strong>
          {own && <span className="self-label">You</span>}
          <time dateTime={message.createdAt} title={date.toLocaleString()}>{time}</time>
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
            <button type="button" className="reaction-pill reaction-add" title="Add a reaction"
              aria-haspopup="dialog" aria-label="Add a reaction" onClick={react}>
              <SmileyIcon size={15} />
            </button>
          </div>
        )}
      </div>
      <div className="row-actions" role="group" aria-label={'Actions for ' + author}>
        {buttons(false)}
      </div>
      <button type="button" className="icon-btn mobile-actions" aria-label={'Message actions for ' + author}
        aria-haspopup="dialog" onClick={() => setPanel('actions')}>
        <KebabHorizontalIcon size={16} />
      </button>
      {status && <span className="copy-status" role="status">{status}</span>}
      {panel === 'actions' && (
        <Dialog label={'Message actions for ' + author} className="message-dialog" onClose={close}>
          <header>
            <h2>{message.username} · {time}</h2>
            <button type="button" className="icon-btn" aria-label="Close" onClick={close}><XIcon size={18} /></button>
          </header>
          {buttons(true)}
        </Dialog>
      )}
      {panel === 'reactions' && (
        <EmojiPicker message={message} me={me} onClose={close} onPick={emoji => {
          close();
          onReact(message.id, emoji);
        }} />
      )}
    </article>
  );
}

export default memo(MessageRow);
