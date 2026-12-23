import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SearchIcon, XIcon } from '@primer/octicons-react';
import Dialog from './Dialog.jsx';

// Keep groups and keyboard order in one list. Matching rooms outrank actions
// when typing a room name, and suggestions never displace an existing match.
function getResults(actions, queryActions, raw) {
  const query = raw.trim().toLowerCase();
  const groups = new Map();
  for (const action of actions) {
    const text = `${action.label} ${action.keywords || ''}`.toLowerCase();
    if (!text.includes(query)) continue;
    const group = action.section || 'Actions';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(action);
  }

  const rooms = groups.get('Rooms');
  if (rooms && query) {
    const prefix = '#' + query.replace(/^#/, '');
    const rank = (item) => {
      const label = item.label.toLowerCase();
      if (label.endsWith(prefix)) return 0;
      return label.includes(prefix) ? 1 : 2;
    };
    rooms.sort((a, b) => rank(a) - rank(b));
    if (rank(rooms[0]) < 2) {
      groups.delete('Rooms');
      return flatten([['Rooms', rooms], ...groups], queryActions?.(raw.trim()));
    }
  }
  return flatten([...groups], query ? queryActions?.(raw.trim()) : []);
}

function flatten(groups, suggestions = []) {
  if (suggestions.length) groups.push(['Suggestions', suggestions]);
  return groups.flatMap(([name, items]) =>
    items.map((item, index) => ({ item, heading: index === 0 ? name : '' }))
  );
}

export default function CommandPalette({ actions = [], queryActions, onClose }) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const inputRef = useRef(null);
  const selectedRef = useRef(null);
  const optionsRef = useRef(null);
  const id = useId();
  const results = useMemo(() => getResults(actions, queryActions, query), [actions, queryActions, query]);
  const active = Math.max(0, results.findIndex(({ item }) => item.id === selectedId));
  const selected = results[active]?.item;

  useLayoutEffect(() => {
    // Keep the section title visible after filtering or wrapping to the top.
    if (!active) optionsRef.current.scrollTop = 0;
    else selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [active, selected?.id, query]);

  const run = (item) => {
    if (!item) return;
    onClose();
    item.run();
  };

  const navigate = (event) => {
    if (event.nativeEvent.isComposing || !results.length) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      run(selected);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setSelectedId(results[(active + step + results.length) % results.length].item.id);
    }
  };

  return (
    <Dialog label="Command palette" className="pw-palette" initialFocusRef={inputRef} onClose={onClose}>
      <div className="pw-palette-search">
        <SearchIcon size={20} />
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded="true"
          aria-autocomplete="list"
          aria-controls={id}
          aria-activedescendant={selected ? `${id}-${active}` : undefined}
          aria-label="Search commands"
          autoComplete="off"
          autoCapitalize="none"
          enterKeyHint="go"
          spellCheck={false}
          placeholder="Find a room or command…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelectedId(null);
          }}
          onKeyDown={navigate}
        />
        <button className="icon-btn" type="button" aria-label="Close" onClick={onClose}>
          <XIcon size={18} />
        </button>
      </div>
      <div id={id} ref={optionsRef} role="listbox" aria-label="Results" className="pw-options">
        {results.map(({ item, heading }, index) => (
          <div key={item.id} role="presentation">
            {heading && <div className="pw-label" aria-hidden="true">{heading}</div>}
            <div
              id={`${id}-${index}`}
              role="option"
              aria-selected={active === index}
              ref={active === index ? selectedRef : null}
              className="pw-option"
              onMouseMove={() => { if (active !== index) setSelectedId(item.id); }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => run(item)}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.hint && <span className="pw-option-hint">{item.hint}</span>}
              <kbd aria-hidden="true">↵</kbd>
            </div>
          </div>
        ))}
      </div>
      {!results.length && <p className="pw-notice" role="status">No matching rooms or commands.</p>}
      <footer className="pw-palette-footer">
        <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
        <span><kbd>Enter</kbd> Select</span>
        <span><kbd>Esc</kbd> Close</span>
      </footer>
    </Dialog>
  );
}
