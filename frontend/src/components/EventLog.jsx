export default function EventLog({ events = [] }) {
  return (
    <div className="event-log" aria-live="polite">
      <div className="event-log__head">
        <span className="eyebrow">Live telemetry</span>
        <span className="event-log__count">{events.length} frames</span>
      </div>
      <ul className="event-log__list">
        {[...events].reverse().slice(0, 80).map((e, idx) => (
          <li key={`${e.at}-${idx}`} className={`event-line level-${e.level || 'info'}`}>
            <span className="event-time">
              {e.at ? new Date(e.at).toLocaleTimeString() : '--:--:--'}
            </span>
            <span className="event-level">{(e.level || 'info').slice(0, 5)}</span>
            <span className="event-msg">{e.message}</span>
          </li>
        ))}
        {!events.length && (
          <li className="event-line level-info">
            <span className="event-msg">Awaiting signal… start a practice or submission run.</span>
          </li>
        )}
      </ul>
    </div>
  );
}
