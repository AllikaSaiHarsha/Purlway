import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRightIcon, CheckCircleIcon } from '@primer/octicons-react';
import Avatar from './Avatar.jsx';
import Dialog, { PanelHeader } from './Dialog.jsx';

const WEEKS = 12;
const DAYS = WEEKS * 7;
const MS_PER_DAY = 86400000;
const shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' });
const messageCount = count => count.toLocaleString() + (count === 1 ? ' message' : ' messages');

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

function Activity({ activity }) {
  const [mine, setMine] = useState(false);
  const [selected, setSelected] = useState(DAYS - 1);
  const [hovered, setHovered] = useState(null);
  const buttons = useRef([]);
  const viewport = useRef(null);
  useLayoutEffect(() => {
    // Keep the latest week visible when a narrow device needs scrolling.
    viewport.current.scrollLeft = viewport.current.scrollWidth;
  }, []);
  const cells = useMemo(() => buildDays(activity, mine), [activity, mine]);
  const day = cells[hovered ?? selected];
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
      <dl className="pw-stats" aria-live="polite" aria-atomic="true">
        <div><dt>Messages</dt><dd>{total.toLocaleString()}</dd></div>
        <div><dt>Active days</dt><dd>{activeDays}</dd></div>
        <div><dt>Day streak</dt><dd>{streak}</dd></div>
      </dl>
      <div className="pw-chart-scroll" ref={viewport}>
        <div className="pw-grid" role="grid" aria-label={mine ? 'Your daily messages' : 'Daily room messages'}
          aria-describedby="pw-grid-help" onMouseLeave={() => setHovered(null)}>
          {Array.from({ length: 7 }, (_, row) => (
            <div role="row" key={row}>
              <span role="rowheader">{weekday.format(cells[row].date)}</span>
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
                      onClick={() => { setHovered(null); setSelected(index); }}
                      onFocus={() => { setHovered(null); setSelected(index); }}
                      onKeyDown={event => navigate(event, index)}
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <p id="pw-grid-help" className="sr-only">Use arrow keys to explore daily counts. Dates are in UTC.</p>
      <div className="pw-chart-caption">
        <span>{shortDate.format(day.date)} UTC · {messageCount(day.count)}</span>
        <span className="pw-legend" aria-hidden="true">
          Less {[0, 1, 2, 3, 4].map(level => <i key={level} data-level={level} />)} More
        </span>
      </div>
    </section>
  );
}

function Highlights({ me, messages, catchUpData, lastSeenAt, onJump }) {
  const recent = (catchUpData?.messages || messages).filter(m => m.username !== 'system');
  const anchor = lastSeenAt && new Date(lastSeenAt).getTime();
  const missed = anchor ? recent.filter(m => new Date(m.createdAt).getTime() > anchor) : recent.slice(-25);
  const count = anchor ? catchUpData?.totalCount ?? missed.length : missed.length;
  const people = anchor ? catchUpData?.peopleCount ?? new Set(missed.map(m => m.username)).size : null;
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
        {anchor ? 'You’re all caught up.' : 'No messages yet.'}
      </p>
    );
  }
  if (!count) return null;

  return (
    <section aria-label="Recent messages">
      <p className="pw-summary" role="status">
        {!anchor || catchUpData?.partial
          ? 'Highlights from the latest ' + messageCount(missed.length)
          : `${messageCount(count)} from ${people} ${people === 1 ? 'person' : 'people'} since your last visit`}
      </p>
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
            <Avatar name={message.username} size={30} own={message.username === me} />
            <span className="pw-preview">
              <strong>{message.username}</strong>
              <span>{message.text}</span>
              {!canJump && <small>Outside the current message history</small>}
            </span>
            {canJump && <><span className="sr-only">Jump to message</span><ArrowRightIcon size={16} /></>}
          </button>
        );
      })}
    </section>
  );
}

export default function CatchUpPanel({
  me, room, messages, catchUpData, lastSeenAt, activity, activityUnavailable, loading, onClose, onJump, onRetry
}) {
  const missingActivity = activityUnavailable || !activity || activity.partial;
  return (
    <Dialog label="Catch me up" className="pw-catchup" onClose={onClose}>
      <PanelHeader title="Catch me up" room={room} onClose={onClose} />
      <div className="pw-body">
        {loading ? (
          <p role="status" className="pw-notice">Gathering recent messages and activity…</p>
        ) : (
          <>
            <Highlights me={me} messages={messages} catchUpData={catchUpData}
              lastSeenAt={lastSeenAt} onJump={onJump} />
            {catchUpData?.partial && (
              <p className="pw-notice" role="status">The full recap is unavailable. Only recent messages are included.</p>
            )}
            {missingActivity
              ? <p className="pw-notice" role="status">Daily activity is unavailable.</p>
              : <Activity activity={activity} />}
            {onRetry && (missingActivity || catchUpData?.partial) && (
              <button type="button" className="btn" onClick={onRetry}>Try again</button>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
