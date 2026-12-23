import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { BoldIcon, CodeIcon, ItalicIcon, PaperAirplaneIcon, QuoteIcon, SmileyIcon, XIcon } from '@primer/octicons-react';
import Dialog from './Dialog.jsx';

const LIMIT = 1000;
const EMPTY = { text: '', reply: null };
const REACTIONS = ['👍', '👎', '😄', '🎉', '😕', '❤️', '🚀', '👀'];
const EMOJI = [...REACTIONS, '😊', '😂', '🤔', '🙌', '💯', '✨', '🔥', '✅'];
const tools = [
  { name: 'Bold', Icon: BoldIcon, mark: '**' },
  { name: 'Italic', Icon: ItalicIcon, mark: '_' },
  { name: 'Inline code', Icon: CodeIcon, mark: '`' },
  { name: 'Quote', Icon: QuoteIcon, mark: '> ' }
];

function fitText(field) {
  field.style.height = 'auto';
  field.style.height = field.scrollHeight + 'px';
}

// The reaction subset matches the server's allowlist. Inserting emoji is plain text.
export function EmojiPicker({ message, me, onPick, onClose }) {
  const heading = message ? 'React to ' + message.username : 'Insert emoji';
  const first = useRef(null);
  return (
    <Dialog label={heading} className="message-dialog" onClose={onClose} initialFocusRef={first}>
      <header>
        <h2>{heading}</h2>
        <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><XIcon size={18} /></button>
      </header>
      <div className="emoji-grid">
        {(message ? REACTIONS : EMOJI).map((emoji, index) => (
          <button key={emoji} type="button" ref={index === 0 ? first : null}
            aria-label={(message ? 'React ' : 'Insert ') + emoji}
            aria-pressed={message ? !!message.reactions?.some(r => r.emoji === emoji && r.users.includes(me)) : undefined}
            onClick={() => onPick(emoji)}>
            {emoji}
          </button>
        ))}
      </div>
    </Dialog>
  );
}

function Composer({ room, drafts, online, onSend, onTyping, onDraftChange }, ref) {
  const input = useRef(null);
  const selection = useRef(null);
  const [draft, setDraft] = useState(() => drafts.current.get(room) || EMPTY);
  const [picker, setPicker] = useState(false);
  const { text: value, reply, pending, error } = draft;
  const sending = !!pending;

  // Returning to a room during delivery should still wait for that same send.
  useEffect(() => {
    if (!pending) return;
    let active = true;
    pending.then(() => {
      if (active) setDraft(drafts.current.get(room) || EMPTY);
    });
    return () => { active = false; };
  }, [pending, drafts, room]);

  useLayoutEffect(() => {
    const field = input.current;
    fitText(field);
    if (selection.current) {
      field.focus();
      field.setSelectionRange(...selection.current);
      selection.current = null;
    }
  }, [draft]);

  // Opening Catch up can reflow a long draft without editing the text.
  useLayoutEffect(() => {
    const field = input.current;
    let width = field.offsetWidth;
    let frame;
    const resize = new ResizeObserver(() => {
      if (field.offsetWidth === width) return;
      width = field.offsetWidth;
      // Apply size changes after the observer finishes this layout pass.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fitText(field));
    });
    resize.observe(field);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, []);

  const edit = (text, range, quote = reply) => {
    if (sending) return;
    const next = { text, reply: quote };
    const hadDraft = drafts.current.has(room);
    const hasDraft = !!(text || quote);
    if (hasDraft) drafts.current.set(room, next);
    else drafts.current.delete(room);
    if (hasDraft !== hadDraft) onDraftChange?.(room, hasDraft);
    if (range) selection.current = range;
    setDraft(next);
    if (text !== value) onTyping(!!text.trim());
  };

  useImperativeHandle(ref, () => ({
    focus: () => input.current.focus(),
    quote: message => {
      if (sending) {
        setDraft({ ...draft, error: 'Finish sending before quoting a message.' });
        return;
      }
      const snippet = Array.from(message.text.replace(/\s+/g, ' ').trim());
      const text = snippet.slice(0, 180).join('') + (snippet.length > 180 ? '…' : '');
      edit(value, [value.length, value.length], { username: message.username, text });
    }
  }));

  const format = mark => {
    const start = input.current.selectionStart;
    const end = input.current.selectionEnd;
    const quote = mark === '> ';
    const before = value.slice(0, start);
    const prefix = quote && before && !before.endsWith('\n') ? '\n' + mark : mark;
    const selected = value.slice(start, end);
    const content = quote ? selected.replaceAll('\n', '\n> ') : selected;
    const position = start + prefix.length;
    edit(before + prefix + content + (quote ? '' : mark) + value.slice(end),
      [position, position + content.length]);
  };

  const insertEmoji = emoji => {
    const { selectionStart: start, selectionEnd: end } = input.current;
    const cursor = start + emoji.length;
    setPicker(false);
    edit(value.slice(0, start) + emoji + value.slice(end), [cursor, cursor]);
  };

  const prefix = reply ? '> **' + reply.username + '** ' + reply.text + '\n\n' : '';
  const text = value.trim();
  const outgoing = prefix + text;
  const count = outgoing.length;
  const tooLong = count > LIMIT;
  const disabled = !online || sending || !text || tooLong;
  const send = () => {
    if (disabled) return;
    onTyping(false);
    input.current.focus();
    // Commit the result to the original room even if this component unmounts.
    const inFlight = { text: value, reply };
    inFlight.pending = onSend(outgoing).then(() => {
      if (drafts.current.get(room) !== inFlight) return;
      drafts.current.delete(room);
      onDraftChange?.(room, false);
    }, err => {
      if (drafts.current.get(room) !== inFlight) return;
      drafts.current.set(room, { text: value, reply, error: err.message });
    });
    drafts.current.set(room, inFlight);
    setDraft(inFlight);
  };

  const keyDown = event => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    } else if ((event.ctrlKey || event.metaKey) && ['b', 'i'].includes(event.key.toLowerCase())) {
      event.preventDefault();
      format(event.key.toLowerCase() === 'b' ? '**' : '_');
    }
  };

  return (
    <div className="composer-wrap">
      {(error || tooLong) && (
        <p className="alert" id="composer-error" role="alert">
          {tooLong ? 'Remove ' + (count - LIMIT) + (count === LIMIT + 1 ? ' character' : ' characters') +
            ' to send' + (reply ? ' with this quote.' : '.') : error}
        </p>
      )}
      <div className="composer">
        {reply && (
          <div className="composer-reply">
            <div id="composer-quote" role="status">
              <span className="sr-only">Replying to </span>
              <strong>{reply.username}</strong> {reply.text}
            </div>
            <button type="button" className="icon-btn" aria-label="Cancel reply" title="Cancel reply"
              disabled={sending} onClick={() => edit(value, [value.length, value.length], null)}>
              <XIcon size={16} />
            </button>
          </div>
        )}
        <textarea ref={input} id="composer-input" rows={1} readOnly={sending}
          placeholder={'Message #' + room} aria-label="Message"
          aria-describedby={['composer-hint', reply && 'composer-quote', (error || tooLong) && 'composer-error'].filter(Boolean).join(' ')}
          aria-invalid={tooLong} value={value} onChange={e => edit(e.target.value)}
          onKeyDown={keyDown} onBlur={() => onTyping(false)} />
        <div className="composer-tools">
          <div className="composer-marks" role="group" aria-label="Markdown formatting">
            {tools.map(({ name, Icon, mark }) => (
              <button type="button" key={name} className="icon-btn" aria-label={name}
                title={name} disabled={sending} onClick={() => format(mark)}>
                <Icon size={16} />
              </button>
            ))}
          </div>
          <button type="button" className="icon-btn composer-emoji" aria-label="Insert emoji"
            title="Insert emoji" aria-haspopup="dialog" disabled={sending} onClick={() => setPicker(true)}>
            <SmileyIcon size={18} />
          </button>
          <span className="sr-only" id="composer-hint">Enter to send. Shift + Enter for a new line.</span>
          {count >= 800 && <span className="composer-count">{count}/{LIMIT}</span>}
          <button type="button" className="btn primary composer-send" aria-label={sending ? 'Sending' : 'Send'}
            title="Send (Enter) · New line (Shift + Enter)"
            disabled={disabled} onClick={send}>
            {sending ? <span className="spinner" /> : <PaperAirplaneIcon size={17} />}
          </button>
        </div>
      </div>
      {picker && <EmojiPicker onPick={insertEmoji} onClose={() => setPicker(false)} />}
    </div>
  );
}

export default forwardRef(Composer);
