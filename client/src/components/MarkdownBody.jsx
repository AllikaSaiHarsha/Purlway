import { memo, useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { CheckIcon, CopyIcon } from '@primer/octicons-react';
import { createPortal } from 'react-dom';
import Dialog from './Dialog.jsx';
import { copyText } from '../lib/clipboard.js';

// Plain-text extraction from an hast subtree (used by the copy button).
function extractText(node) {
  if (!node) return '';
  if (node.type === 'text') return node.value || '';
  if (Array.isArray(node.children)) return node.children.map(extractText).join('');
  return '';
}

// Language from a fenced block: pre > code.className = ["hljs", "language-js"].
function findLanguage(node) {
  const code = Array.isArray(node?.children)
    ? node.children.find((c) => c.tagName === 'code')
    : null;
  const cls = code?.properties?.className;
  const list = Array.isArray(cls) ? cls : cls ? [cls] : [];
  const lang = list.find((c) => typeof c === 'string' && c.startsWith('language-'));
  return lang ? lang.slice('language-'.length) : '';
}

// Fenced code block: language label, copy button, horizontal scroll.
function CodeBlock({ node, children }) {
  const [status, setStatus] = useState('');
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const text = extractText(node);
  const lang = findLanguage(node);

  const copy = async () => {
    const copied = await copyText(text);
    clearTimeout(timer.current);
    setStatus(copied ? 'Copied' : 'Copy failed');
    timer.current = setTimeout(() => setStatus(''), 2000);
  };

  return (
    <div className="code-block">
      <div className="code-block-head">
        <span className="code-block-lang">{lang || 'code'}</span>
        <button
          type="button"
          className="code-copy"
          aria-label={status || 'Copy code'}
          onClick={copy}
        >
          {status === 'Copied' ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
          <span role="status">{status || 'Copy'}</span>
        </button>
      </div>
      <pre>{children}</pre>
    </div>
  );
}

// Do not contact a sender-selected host until the reader chooses to load it.
function Attachment({ src, alt }) {
  const [loaded, setLoaded] = useState('');
  const [large, setLarge] = useState(false);
  const [error, setError] = useState(false);
  let url;
  try {
    url = new URL(src);
  } catch {
    return <span>{alt || 'Image unavailable'}</span>;
  }
  if (!['http:', 'https:'].includes(url.protocol)) return <span>{alt || 'Image unavailable'}</span>;
  if (loaded === src && !error) {
    return (
      <>
        <button type="button" className="image-preview" aria-label={'Enlarge ' + (alt || 'shared image')}
          aria-haspopup="dialog" onClick={event => { event.preventDefault(); setLarge(true); }}>
          <img src={src} alt={alt || 'Shared image'} referrerPolicy="no-referrer"
            loading="lazy" decoding="async" onError={() => setError(true)} />
        </button>
        {large && createPortal(
          <Dialog label={alt || 'Shared image'} className="image-dialog" onClose={() => setLarge(false)}>
            <button type="button" aria-label="Close image" onClick={() => setLarge(false)}>
              <img src={src} alt={alt || 'Shared image'} referrerPolicy="no-referrer" />
              <span>Close image</span>
            </button>
          </Dialog>, document.body
        )}
      </>
    );
  }
  return (
    <button type="button" className="md-image"
      onClick={event => {
        // A Markdown image can also be wrapped in an external link.
        event.preventDefault();
        setLoaded(src);
        setError(false);
      }}>
      {error ? 'Retry image' : 'Load image'} from {url.host}{alt && ' · ' + alt}
    </button>
  );
}

const components = {
  img: Attachment,
  pre: CodeBlock,
  // Links open in a new tab; markdown HTML is escaped by react-markdown by default.
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
};

// Renders message text as GitHub-flavored markdown with syntax highlighting.
function MarkdownBody({ text }) {
  return (
    <div className="markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={components}
      >
        {text}
      </Markdown>
    </div>
  );
}

export default memo(MarkdownBody);
