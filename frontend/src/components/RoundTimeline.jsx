export default function RoundTimeline({ rounds = [] }) {
  if (!rounds.length) {
    return (
      <div className="timeline empty">
        <p>No rounds yet. Practice case 1 until it passes, then run a full submission.</p>
      </div>
    );
  }

  return (
    <ol className="timeline">
      {rounds.map((r) => (
        <li key={r.roundId || r.roundNumber} className={`timeline__item is-${r.status}`}>
          <div className="timeline__badge">{r.roundNumber || '?'}</div>
          <div className="timeline__body">
            <div className="timeline__title">
              Case {r.case ?? '—'} · {r.type || 'open'} · {r.status}
            </div>
            <div className="timeline__answer mono">{r.answer || '…………………………………'}</div>
            {r.feedback?.failed_because && (
              <div className="timeline__fail">
                Failed: {(r.feedback.failed_because || []).join(', ')}
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
