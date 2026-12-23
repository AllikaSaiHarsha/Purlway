import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRightIcon, CheckCircleIcon, HistoryIcon, XIcon } from '@primer/octicons-react';
import Avatar from './Avatar.jsx';
import Dialog from './Dialog.jsx';

const WEEKS = 12;
const DAYS = WEEKS * 7;
const MS_PER_DAY = 86400000;
const shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const tableDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
const localTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const localDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const messageCount = count => count.toLocaleString() + (count === 1 ? ' message' : ' messages');

function timestamp(value) {
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return localTime.format(date);
  return date.getFullYear() === today.getFullYear() ? localDay.format(date) : date.toLocaleDateString();
}

function buildDays(activity, mine) {
  // The API groups by UTC date. Use its clock for the window, even if the
  // browser is in a different time zone or the device clock has drifted.
  const today = activity.today || new Date().toISOString().slice(0, 10);
  const end = Date.parse(today + 'T00:00:00Z');
  const counts = mine ? activity.mineDays : activity.days;
  return Array.from({ length: DAYS }, (_, index) => {
    const date = new Date(end - (DAYS - 1 - index) * MS_PER_DAY);
    const key = date.toISOString().slice(0, 10);
    return { date, key, count: counts?.[key] || 0 };
  });
}

const Activity = memo(function Activity({ activity }) {
  const [mine, setMine] = useState(false);
  const [selected, setSelected] = useState(DAYS - 1);
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(false);
  const helpId = useId();
  const buttons = useRef([]);
  const viewport = useRef(null);
  useLayoutEffect(() => {
    // Keep the latest week visible when a narrow device needs scrolling.
    viewport.current.scrollLeft = viewport.current.scrollWidth;
  }, []);
  const cells = useMemo(() => buildDays(activity, mine), [activity, mine]);
  const day = hovered !== null || focused ? cells[hovered ?? selected] : null;
  const total = cells.reduce((sum, cell) => sum + cell.count, 0);
  const activeDays = cells.filter(cell => cell.count).length;
  let streak = 0;
  for (let i = cells.at(-1).count ? DAYS - 1 : DAYS - 2; i >= 0 && cells[i].count; i--) streak++;

  // Each column is one week, so horizontal movement shifts by seven days.
  const navigate = (event, index) => {
    const weekdayIndex = index % 7;
    const moves = {
      ArrowLeft: index - 7,
      ArrowRight: index + 7,
      ArrowUp: weekdayIndex > 0 ? index - 1 : index,
      ArrowDown: weekdayIndex < 6 ? index + 1 : index,
      Home: event.ctrlKey ? 0 : weekdayIndex,
      End: event.ctrlKey ? DAYS - 1 : DAYS - 7 + weekdayIndex
    };
    const next = moves[event.key];
    if (typeof next !== 'number') return;
    event.preventDefault();
    buttons.current[next]?.focus();
  };

  return (
    <section className="pw-activity" aria-label="Activity over the last 12 weeks">
      <div className="pw-chart-head">
        <h3>Last 12 weeks</h3>
        <div role="group" aria-label="Show activity for" className="pw-switch">
          <button type="button" aria-pressed={!mine} onClick={() => setMine(false)}>Room</button>
          <button type="button" aria-pressed={mine} onClick={() => setMine(true)}>You</button>
        </div>
      </div>
      <div className="pw-chart-scroll" ref={viewport}>
        <div className="pw-grid" role="grid" aria-label={mine ? 'Your daily messages' : 'Daily room messages'}
          aria-describedby={helpId} onMouseLeave={() => setHovered(null)} onBlur={() => setFocused(false)}>
          {Array.from({ length: 7 }, (_, row) => (
            <div role="row" key={row}>
              {Array.from({ length: WEEKS }, (_, week) => {
                const index = week * 7 + row;
                const cell = cells[index];
                const level = [1, 3, 6, 10].filter(min => cell.count >= min).length;
                return (
                  <div role="gridcell" key={cell.key}>
                    <button
                      type="button"
                      ref={node => { buttons.current[index] = node; }}
                      aria-label={longDate.format(cell.date) + ', ' + messageCount(cell.count)}
                      aria-pressed={selected === index}
                      tabIndex={selected === index ? 0 : -1}
                      data-level={level}
                      onMouseEnter={() => setHovered(index)}
                      onClick={event => event.currentTarget.focus({ preventScroll: true })}
                      onFocus={() => { setFocused(true); setHovered(null); setSelected(index); }}
                      onKeyDown={event => navigate(event, index)}
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <p id={helpId} className="sr-only">Use arrow keys to explore daily counts. Dates are in UTC.</p>
      <div className="pw-chart-caption">
        <span role="status" className={day ? 'sr-only' : undefined}>
          <span className="sr-only">{mine ? 'You' : 'Room'}, last 12 weeks, </span>
          {messageCount(total)}
        </span>
        {day && <span>{shortDate.format(day.date)} UTC · {messageCount(day.count)}</span>}
        <span className="pw-legend" aria-hidden="true">
          Less {[0, 1, 2, 3, 4].map(level => <i key={level} data-level={level} />)} More
        </span>
      </div>
      <details className="pw-totals">
        <summary>Daily totals · UTC</summary>
        <p>{messageCount(total)} · {activeDays} active {activeDays === 1 ? 'day' : 'days'} · {streak}-day streak</p>
        <table>
          <caption className="sr-only">{mine ? 'Your messages' : 'Room messages'} by date in UTC</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Messages</th></tr></thead>
          <tbody>
            {cells.slice().reverse().map(cell => (
              <tr key={cell.key}>
                <th scope="row"><time dateTime={cell.key}>{tableDate.format(cell.date)}</time></th>
                <td>{cell.count.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
});

function Highlights({ me, room, messages, catchUpData, lastSeenAt, onJump }) {
  const recent = (catchUpData?.messages || messages).filter(m => m.username !== 'system');
  const anchor = Date.parse(lastSeenAt);
  const sinceVisit = Number.isFinite(anchor);
  const complete = sinceVisit && !catchUpData?.partial;
  const missed = sinceVisit ? recent.filter(m => Date.parse(m.createdAt) > anchor) : recent.slice(-25);
  const count = complete ? catchUpData?.totalCount ?? missed.length : missed.length;
  const people = complete && catchUpData?.peopleCount != null
    ? catchUpData.peopleCount : new Set(missed.map(m => m.username)).size;
  const loaded = new Set(messages.map(m => m.id));

  // One preview per person so a run of messages from one writer cannot
  // crowd other participants out of the recap.
  const highlights = new Map();
  for (let i = missed.length - 1; i >= 0 && highlights.size < 4; i--) {
    const message = missed[i];
    if (!highlights.has(message.username)) highlights.set(message.username, message);
  }

  if (!count && !catchUpData?.partial) {
    return (
      <p className="pw-caught-up" role="status">
        <CheckCircleIcon size={18} />
        {sinceVisit ? 'You’re all caught up in #' + room + '.' : 'No messages in #' + room + ' yet.'}
      </p>
    );
  }
  if (!count) return null;

  return (
    <section aria-label="Recent messages">
      <div className="pw-summary" role="status">
        <strong>{!complete && 'Latest '}{messageCount(count)}</strong>
        <span>{people.toLocaleString()} {people === 1 ? 'person' : 'people'} in #{room}
          {complete && <> since <time dateTime={lastSeenAt} title={new Date(anchor).toLocaleString()}>{timestamp(anchor)}</time></>}
        </span>
      </div>
      {highlights.size > 0 && <h3 className="pw-label">Latest by person</h3>}
      {[...highlights.values()].map(message => {
        const canJump = loaded.has(message.id);
        return (
          <button
            key={message.id}
            className="pw-highlight"
            type="button"
            disabled={!canJump}
            onClick={() => onJump(message.id)}
          >
            <span className="pw-highlight-head">
              <Avatar name={message.username} size={27} />
              <strong>{message.username}{message.username === me && ' (you)'}</strong>
              <time dateTime={message.createdAt} title={new Date(message.createdAt).toLocaleString()}>
                {timestamp(message.createdAt)}
              </time>
              {canJump && <><span className="sr-only">Jump to message</span><ArrowUpRightIcon size={15} /></>}
            </span>
            <span className="pw-preview">
              {message.text
                  .replace(/^> \*\*[^\n]+?\*\* [^\n]*\n\n(?=\S)/, '')
                  .replace(/\*\*([^*\n]+)\*\*/g, '$1')
                  .replace(/!\[([^\]]*)\]\([^)]+\)/g, (_, alt) => alt || 'Image')}
            </span>
            {!canJump && <small>Outside the current message history</small>}
          </button>
        );
      })}
    </section>
  );
}

export default function CatchUpPanel({
  me, room, messages, catchUpData, lastSeenAt, activity, activityUnavailable, loading, compact, onClose, onJump, onRetry
}) {
  const closeRef = useRef(null);
  useLayoutEffect(() => {
    if (!compact) closeRef.current?.focus({ preventScroll: true });
  }, [compact]);

  const missingActivity = activityUnavailable || !activity || activity.partial;
  const content = (
    <>
      <header className="pw-heading">
        <HistoryIcon size={19} />
        <h2>Catch up</h2>
        <button ref={closeRef} type="button" className="icon-btn" aria-label="Close catch up" onClick={onClose}>
          <XIcon size={20} />
        </button>
      </header>
      <div className="pw-body">
        {loading ? (
          <p role="status" className="pw-notice">
            <span className="spinner" aria-hidden="true" /> Gathering recent messages and activity…
          </p>
        ) : (
          <>
            <Highlights me={me} room={room} messages={messages} catchUpData={catchUpData}
              lastSeenAt={lastSeenAt} onJump={onJump} />
            {catchUpData?.partial && (
              <p className="pw-notice" role="status">The full recap is unavailable. Only recent messages are included.</p>
            )}
            {missingActivity
              ? <p className="pw-notice" role="status">Daily activity is unavailable.</p>
              : <Activity activity={activity} />}
            {onRetry && (missingActivity || catchUpData?.partial) && (
              <button type="button" className="btn" onClick={() => {
                closeRef.current?.focus({ preventScroll: true });
                onRetry();
              }}>Try again</button>
            )}
          </>
        )}
      </div>
    </>
  );

  if (compact) return (
    <Dialog label="Catch me up" className="pw-catchup" onClose={onClose}>{content}</Dialog>
  );
  return (
    <aside className="pw-catchup" aria-label="Catch me up" onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }}>
      {content}
    </aside>
  );
}
