import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { BoldIcon, CodeIcon, ItalicIcon, PaperAirplaneIcon, QuoteIcon } from '@primer/octicons-react';

const LIMIT = 1000;
const tools = [
  { name: 'Bold', Icon: BoldIcon, mark: '**' },
  { name: 'Italic', Icon: ItalicIcon, mark: '_' },
  { name: 'Inline code', Icon: CodeIcon, mark: '`' },
  { name: 'Quote', Icon: QuoteIcon, mark: '> ' }
];

// The parent holds a per-session draft map so changing rooms never loses text.
function Composer({ room, drafts, online, onSend, onTyping }, ref) {
  const input = useRef(null);
  const selection = useRef(null);
  const [value, setValue] = useState(() => drafts.current.get(room) || '');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useLayoutEffect(() => {
    const field = input.current;
    field.style.height = 'auto';
    field.style.height = field.scrollHeight + 'px';
    if (selection.current) {
      field.focus();
      field.setSelectionRange(...selection.current);
      selection.current = null;
    }
  }, [value]);

  const edit = (text, range) => {
    if (sending) return;
    if (text) drafts.current.set(room, text);
    else drafts.current.delete(room);
    if (range) selection.current = range;
    setValue(text);
    setError('');
    onTyping(!!text.trim());
  };

  useImperativeHandle(ref, () => ({
    focus: () => input.current.focus(),
    quote: message => {
      if (sending) {
        setError('Finish sending before quoting a message.');
        return;
      }
      const snippet = message.text.replace(/\s+/g, ' ').trim();
      const quote = snippet.length > 180 ? Array.from(snippet).slice(0, 180).join('') + '…' : snippet;
      const text = '> **' + message.username + '** ' + quote + '\n\n' + value;
      edit(text, [text.length, text.length]);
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

  const tooLong = value.length > LIMIT;
  const disabled = !online || sending || !value.trim() || tooLong;
  const send = async () => {
    if (disabled) return;
    setError('');
    setSending(true);
    onTyping(false);
    try {
      await onSend(value.trim());
      if (drafts.current.get(room) === value) drafts.current.delete(room);
      if (!mounted.current) return;
      setValue('');
      if (!document.querySelector('dialog[open]')) input.current?.focus();
    } catch (err) {
      if (mounted.current) setError(err.message);
    } finally {
      if (mounted.current) setSending(false);
    }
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
        <p className="alert" role="alert">
          {tooLong ? 'Remove ' + (value.length - LIMIT) + ' characters to send this message.' : error}
        </p>
      )}
      <div className="composer">
        <textarea ref={input} id="composer-input" rows={1} readOnly={sending}
          placeholder={'Message #' + room} aria-label="Message" aria-describedby="composer-hint"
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
          <span id="composer-hint">Enter to send · Shift + Enter for a new line</span>
          {value.length >= 800 && <span className="composer-count">{value.length}/{LIMIT}</span>}
          <button type="button" className="btn primary" aria-label={sending ? 'Sending' : 'Send'}
            disabled={disabled} onClick={send}>
            <span>{sending ? 'Sending…' : 'Send'}</span>
            <PaperAirplaneIcon size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

export default forwardRef(Composer);
